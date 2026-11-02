import { createFileRoute } from '@tanstack/react-router';
export const Route=createFileRoute('/api/script-test')({server:{handlers:{
  POST:async({request})=>{
    const {boundedBody,testConnection,ScriptError}=await import('@/lib/script/service.server');
    try{return Response.json(await testConnection(request,await boundedBody(request)),{headers:{'Cache-Control':'no-store'}});}
    catch(error){return Response.json({error:error instanceof ScriptError?error.message:'连接测试失败，请稍后重试'},{status:error instanceof ScriptError?error.status:500});}
  },
}}});
