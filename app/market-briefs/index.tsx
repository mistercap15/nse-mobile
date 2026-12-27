import React,{useState} from "react";
import {ActivityIndicator,SectionList,Pressable,Text,View} from "react-native";
import {useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import {useColors} from "@/lib/theme";
import {fetchBriefs} from "@/lib/marketBriefApi";
import {enrollBriefDevice,supportsMcxPush} from "@/lib/pushNotifications";
const fmt=(date:string)=>new Date(date).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
export default function MarketBriefs(){
 const c=useColors(),router=useRouter();
 const query=useQuery({queryKey:["market-briefs"],queryFn:fetchBriefs,staleTime:15000,refetchOnMount:"always"});
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[filter,setFilter]=useState("All");
 const options=["All","NSE","MCX","Flows","Outlook"];
 const matches=(kind:string)=>filter==="All"||(filter==="NSE"&&["pre-market","focus-sector","post-market"].includes(kind))||(filter==="MCX"&&kind.startsWith("mcx-"))||(filter==="Flows"&&kind==="smart-money")||(filter==="Outlook"&&["weekly","monthly-expiry"].includes(kind));
 const dates=new Map<string,NonNullable<typeof query.data>>();
 for(const item of query.data??[]){if(!matches(item.kind))continue;const day=item.id.split(":")[0];const current=dates.get(day)??[];current.push(item);dates.set(day,current);}
 const istDay=(offset:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()+offset*86400000));
 const sections=Array.from(dates.entries()).map(([day,data])=>({title:day===istDay(0)?"Today":day===istDay(-1)?"Yesterday":new Date(day+"T12:00:00+05:30").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}),data}));
 async function enroll(enable:boolean){setBusy(true);try{await enrollBriefDevice(enable);setNotice(enable?"Alerts enabled on this device.":"Alerts disabled on this device.")}catch(e){setNotice(e instanceof Error?e.message:"Could not update alerts")}finally{setBusy(false)}}
 return <SectionList style={{flex:1,backgroundColor:c.bg}} contentContainerStyle={{padding:16,gap:12}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} refreshing={query.isRefetching} onRefresh={()=>void query.refetch()} sections={sections} stickySectionHeadersEnabled={false} keyExtractor={r=>r.id}
 renderSectionHeader={({section})=><Text style={{color:c.soft,fontSize:13,fontWeight:"800",paddingTop:8,paddingBottom:2}}>{section.title}</Text>}
 ListHeaderComponent={<View style={{gap:10,marginBottom:8}}><Text style={{color:c.text,fontWeight:"800",fontSize:28}}>Your market briefing</Text><Text style={{color:c.soft,fontSize:14,lineHeight:21}}>NSE · MCX · Smart money · Weekly and expiry outlooks</Text>
 {supportsMcxPush&&<View style={{flexDirection:"row",gap:8}}><Pressable accessibilityRole="button" disabled={busy} onPress={()=>void enroll(true)} style={{padding:12,backgroundColor:c.accentBg,borderRadius:14,flex:1}}><Text style={{color:c.text,fontWeight:"700",textAlign:"center"}}>Enable alerts here</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={()=>void enroll(false)} style={{padding:12,backgroundColor:c.card,borderRadius:14}}><Text style={{color:c.soft}}>Disable</Text></Pressable></View>}
 <View style={{flexDirection:"row",gap:6,flexWrap:"wrap"}}>{options.map(opt=><Pressable key={opt} accessibilityRole="button" accessibilityState={{selected:filter===opt}} onPress={()=>setFilter(opt)} style={{paddingHorizontal:10,paddingVertical:8,borderRadius:16,backgroundColor:filter===opt?c.accentBg:c.card,borderColor:filter===opt?c.accent:c.border,borderWidth:1}}><Text style={{fontWeight:"700",fontSize:12,color:filter===opt?c.accent:c.soft}}>{opt}</Text></Pressable>)}</View>
 {notice!==""&&<Text accessibilityLiveRegion="polite" style={{color:c.soft}}>{notice}</Text>}
 {query.isError&&<Text style={{color:c.amber}}>Unable to refresh. {query.data?"Showing last loaded reports.":"Pull to retry."}</Text>}</View>}
 ListEmptyComponent={query.isPending?<ActivityIndicator color={c.accent}/>:!query.isError?<Text style={{color:c.soft,padding:16}}>{filter==="All"?"Your first published briefing will appear here.":"No reports in this category."}</Text>:null}
 renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>router.push({pathname:"/market-briefs/[id]",params:{id:item.id}} as never)} style={{padding:16,gap:8,backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:18}}>
 <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}><Text style={{color:c.accent,fontWeight:"700",fontSize:12,textTransform:"uppercase"}}>{item.kind.replace(/-/g," ")}</Text><Text style={{color:c.soft,fontSize:12}}>{fmt(item.scheduledFor)} IST</Text></View>
 <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Text style={{flex:1,color:c.text,fontSize:17,fontWeight:"800"}}>{item.title}</Text><Ionicons name="chevron-forward" color={c.dim} size={18}/></View><Text numberOfLines={2} style={{color:c.soft,lineHeight:20}}>{item.body}</Text></Pressable>}/>;
}
