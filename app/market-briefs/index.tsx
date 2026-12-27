import React,{useState} from "react";
import {ActivityIndicator,FlatList,Pressable,Text,View} from "react-native";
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
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 async function enroll(enable:boolean){setBusy(true);try{await enrollBriefDevice(enable);setNotice(enable?"Alerts enabled on this device.":"Alerts disabled on this device.")}catch(e){setNotice(e instanceof Error?e.message:"Could not update alerts")}finally{setBusy(false)}}
 return <FlatList style={{flex:1,backgroundColor:c.bg}} contentContainerStyle={{padding:16,gap:12}} showsVerticalScrollIndicator={false} refreshing={query.isRefetching} onRefresh={()=>void query.refetch()} data={query.data??[]} keyExtractor={r=>r.id}
 ListHeaderComponent={<View style={{gap:10,marginBottom:8}}><Text style={{color:c.text,fontWeight:"800",fontSize:28}}>Your market briefing</Text><Text style={{color:c.soft,fontSize:14,lineHeight:21}}>NSE · MCX · Smart money · Weekly and expiry outlooks</Text>
 {supportsMcxPush&&<View style={{flexDirection:"row",gap:8}}><Pressable accessibilityRole="button" disabled={busy} onPress={()=>void enroll(true)} style={{padding:12,backgroundColor:c.accentBg,borderRadius:14,flex:1}}><Text style={{color:c.text,fontWeight:"700",textAlign:"center"}}>Enable alerts here</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={()=>void enroll(false)} style={{padding:12,backgroundColor:c.card,borderRadius:14}}><Text style={{color:c.soft}}>Disable</Text></Pressable></View>}
 {notice!==""&&<Text accessibilityLiveRegion="polite" style={{color:c.soft}}>{notice}</Text>}
 {query.isError&&<Text style={{color:c.amber}}>Unable to refresh. {query.data?"Showing last loaded reports.":"Pull to retry."}</Text>}</View>}
 ListEmptyComponent={query.isPending?<ActivityIndicator color={c.accent}/>:!query.isError?<Text style={{color:c.soft,padding:16}}>Your first published briefing will appear here.</Text>:null}
 renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>router.push({pathname:"/market-briefs/[id]",params:{id:item.id}} as never)} style={{padding:16,gap:8,backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:18}}>
 <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}><Text style={{color:c.accent,fontWeight:"700",fontSize:12,textTransform:"uppercase"}}>{item.kind.replace(/-/g," ")}</Text><Text style={{color:c.soft,fontSize:12}}>{fmt(item.scheduledFor)} IST</Text></View>
 <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Text style={{flex:1,color:c.text,fontSize:17,fontWeight:"800"}}>{item.title}</Text><Ionicons name="chevron-forward" color={c.dim} size={18}/></View><Text numberOfLines={2} style={{color:c.soft,lineHeight:20}}>{item.body}</Text></Pressable>}/>;
}
