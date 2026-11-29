import {ApiError,uuid} from "@/lib/server/api-v1";
import {sessionCookie} from "@/lib/server/private-routing";
import {authorizeCookie,binding} from "@/lib/server/web-auth/core";
import {protectRequest,secretKey} from "@/lib/server/web-auth/crypto";
import {enforceRequestLimits} from "@/lib/server/request-limits";
import {companyPermission,type CompanyPermission} from "@/lib/server/saas/permissions";
import type {WebAuthServices} from "@/lib/server/web-auth/runtime";
import type {CompanyDatabase,CompanyScope,CompanyTransaction} from "@/lib/server/saas/transactions";

export type BusinessServices={auth:WebAuthServices;database:CompanyDatabase};
export async function requireBusinessScope(request:Request,company:unknown,permission:CompanyPermission,services:BusinessServices|undefined):Promise<CompanyScope>{
  if(!services)throw new ApiError(503,"UNAVAILABLE","Business integrations are not configured.");
  const capability=companyPermission(permission),cookie=sessionCookie(request.headers);
  const principal=await authorizeCookie(cookie,services.auth);
  if(!["GET","HEAD","POST","PUT","PATCH","DELETE"].includes(request.method))throw new ApiError(405,"INVALID_REQUEST","Method unavailable.");
  if(!["GET","HEAD"].includes(request.method))protectRequest(request,services.auth.config.origin,binding(services.auth,principal),services.auth.config.csrfSecret);
  await enforceRequestLimits(services.auth.store,[{key:secretKey(services.auth.config.csrfSecret,`business:user:${principal.userId}`),limit:120,windowMs:60000}]);
  // Server route code chooses capability. A selected company never grants access;
  // the database repeats live membership/permission checks and locks them.
  const scope={sessionCookie:cookie,companyId:uuid(company).toLowerCase(),permission:capability};
  // Team members can be limited to VAT or to ORS (Team page). Only pages and data that belong to one
  // side are checked; shared records (invoices, suppliers, documents, scanning) stay available to both.
  const area=appArea(new URL(request.url).pathname);
  if(area){
    let modules:string[]|null=null;
    try{modules=await services.database.scoped(scope,async tx=>((await tx.query("SELECT saas.member_modules($1::uuid) AS modules",[scope.companyId])).rows[0]?.modules as string[]|null)??null);}
    catch(error){if((error as {code?:string}).code!=="42883")throw error;} // before migration 055: everyone has both
    if(modules&&!modules.includes(area))throw new ApiError(403,"FORBIDDEN",area==="ors"?"Your access to this company does not include ORS ordering. Ask the company owner.":"Your access to this company does not include VAT management. Ask the company owner.");
  }
  return scope;
}

// The part of the app an API path belongs to, or null when both VAT and ORS use it.
export function appArea(pathname:string):"vat"|"ors"|null{
  if(/^\/api\/ors(\/|$)/.test(pathname)||/^\/api\/business\/(price-comparison|supplier-orders)(\/|$)/.test(pathname))return "ors";
  if(/^\/api\/business\/(vat-report|invoice-report|analytics)(\/|$)/.test(pathname))return "vat";
  return null;
}
export async function withCompanyRequest<T>(request:Request,company:unknown,permission:CompanyPermission,services:BusinessServices|undefined,operation:(tx:CompanyTransaction)=>Promise<T>):Promise<T>{
  const scope=await requireBusinessScope(request,company,permission,services);
  return services!.database.scoped(scope,operation);
}
