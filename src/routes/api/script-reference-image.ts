import { createFileRoute } from '@tanstack/react-router';
export const Route=createFileRoute('/api/script-reference-image')({server:{handlers:{
  POST:async({request})=>{
    const {boundedBody,ScriptError}=await import('@/lib/script/service.server');
    const {recognizeImage}=await import('@/lib/script/reference.server');
    try{return Response.json(await recognizeImage(request,await boundedBody(request,5_100_000)),{headers:{'Cache-Control':'no-store'}});}
    catch(error){return Response.json({error:error instanceof ScriptError?error.message:'图片识别失败，请稍后重试'},{status:error instanceof ScriptError?error.status:500});}
  },
}}});
