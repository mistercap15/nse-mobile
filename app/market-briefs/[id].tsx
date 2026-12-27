import React from "react";
import {ActivityIndicator,Linking,Pressable,RefreshControl,ScrollView,Text,View} from "react-native";
import {useLocalSearchParams} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {useColors} from "@/lib/theme";
import {fetchBrief} from "@/lib/marketBriefApi";
export default function BriefDetail(){
 const c=useColors(),{id}=useLocalSearchParams<{id:string}>();
 const query=useQuery({queryKey:["market-brief",id],queryFn:()=>fetchBrief(id),enabled:typeof id==="string"});
 const item=query.data;
 return <ScrollView style={{backgroundColor:c.bg,flex:1}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:18,gap:16}} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={()=>void query.refetch()}/>}>
 {query.isPending&&<ActivityIndicator color={c.accent}/>}
 {query.isError&&<Text style={{color:c.amber}}>Unable to load briefing. Pull to retry.</Text>}
 {item&&<><Text style={{color:c.accent,fontSize:12,fontWeight:"800",textTransform:"uppercase"}}>{item.kind.replace(/-/g," ")}</Text><Text style={{color:c.text,fontSize:26,fontWeight:"800"}}>{item.title}</Text>
 <Text style={{color:c.soft,fontSize:13}}>Data as of {new Date(item.asOf).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</Text>
 <View style={{backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:18,padding:16,gap:12}}>{item.body.split("\n").filter(Boolean).map((line,i)=><Text selectable key={i} style={{color:c.text,fontSize:15,lineHeight:23,fontWeight:line.startsWith("**")?"700":"400",fontStyle:line==="_Analysis, not advice._"?"italic":"normal"}}>{line==="_Analysis, not advice._"?"Analysis, not advice.":line.replace(/\*\*/g,"")}</Text>)}</View>
 <Text style={{color:c.text,fontSize:16,fontWeight:"700"}}>Sources</Text>{item.sources.map((s,i)=><Pressable key={i} accessibilityRole="link" onPress={()=>{if(s.url.startsWith("https://"))void Linking.openURL(s.url).catch(()=>{})}} style={{paddingVertical:8}}><Text style={{color:c.accent,lineHeight:20}}>{s.label}</Text></Pressable>)}</>}
 </ScrollView>
}
