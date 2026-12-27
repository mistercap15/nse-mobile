import { request } from "./client";
export type Brief = { id:string;kind:string;title:string;body:string;asOf:string;scheduledFor:string;createdAt:string;sources:{label:string;url:string}[];delivery?:{status:string};context?:Record<string,unknown> };
export async function fetchBriefs(){const r=await request<{reports:Brief[]}>("/api/market-briefs",{params:{limit:90},timeoutMs:15000});return r.reports}
export async function fetchBrief(id:string){const r=await request<{report:Brief}>("/api/market-briefs",{params:{id},timeoutMs:15000});return r.report}
export async function setBriefDevice(token:string,action:"enable"|"disable"){const r=await request<{ok:boolean}>("/api/market-briefs/device",{method:"POST",body:{token,action},timeoutMs:15000});if(!r.ok)throw Error("Server did not confirm registration")}

export async function getBriefDeviceStatus(token: string): Promise<boolean> {
 const result = await request<{ok:boolean;enrolled:boolean}>("/api/market-briefs/device", {
  method:"POST",body:{token,action:"status"},timeoutMs:15000,
 });
 if(result?.ok!==true||typeof result.enrolled!=="boolean")throw Error("Could not verify notification status.");
 return result.enrolled;
}
