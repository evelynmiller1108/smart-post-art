import { createFileRoute } from '@tanstack/react-router';
export const Route=createFileRoute('/api/script-reference-url')({server:{handlers:{
  POST:async({request})=>{
    const {boundedBody,ScriptError}=await import('@/lib/script/service.server');
    const {extractUrls}=await import('@/lib/script/reference.server');
    try{return Response.json(await extractUrls(request,await boundedBody(request,16*1024)),{headers:{'Cache-Control':'no-store'}});}
    catch(error){return Response.json({error:error instanceof ScriptError?error.message:'网页提取失败，请稍后重试'},{status:error instanceof ScriptError?error.status:500});}
  },
}}});
