import { createFileRoute } from '@tanstack/react-router';
export const Route=createFileRoute('/api/script')({server:{handlers:{
  GET:async()=>{
    const {textConfig}=await import('@/lib/script/service.server');
    try{return Response.json({configured:!!textConfig().key});}catch{return Response.json({configured:false});}
  },
  POST:async({request})=>{
    const {boundedBody,generateScript,ScriptError}=await import('@/lib/script/service.server');
    try{return Response.json(await generateScript(request,await boundedBody(request)),{headers:{'Cache-Control':'no-store'}});}
    catch(error){return Response.json({error:error instanceof ScriptError?error.message:'文本生成失败，请稍后重试'},{status:error instanceof ScriptError?error.status:500});}
  },
}}});