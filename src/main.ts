import express from 'express'
import { authenticationController, userController } from './modules';
import { globalErrorHandling } from './middleware';
import { ORIGINS, PORT } from './config';
import { bootstrap } from './DB/connection.db';
import cors from 'cors'
import { postController } from './modules/post';
import { cloudService, notificationService } from './common/service';
import {promisify} from "node:util"
import {pipeline} from "node:stream"

const s3Response = promisify(pipeline);
const  app:express.Application = express();

var corsOptions = {
  origin: function (origin: string, callback: Function) {
    if(!ORIGINS.includes(origin)){
        callback(new Error("Unauthorized Origin" , {cause:{status:401}}) , ORIGINS)
    }else{
        callback(null , ORIGINS)
    }
  }
}
app.use(cors(), express.json())
app.use("/upload" , express.static("./upload"))
bootstrap(app , PORT);

app.get("/upload/pre-signed/*path" , async(req:express.Request , res:express.Response , next:express.NextFunction):Promise<any>=>{
    const Key = (req.params.path as string[]).join("/");
    const {download ="false" , filename = (req.params.path as string[]).pop()} = req.query as {download?:"true"|"false" , filename?: string}
    const url = await cloudService.createPreSignedFetchLink({Key , download , filename});
  return res.status(200).json({message:"Done" , url})
})
app.get("/upload/*path" , async(req:express.Request , res:express.Response , next:express.NextFunction):Promise<any>=>{
    const Key = (req.params.path as string[]).join("/");
    const {Body} = await cloudService.getAsset({Key});
    const {download ="false" , filename = (req.params.path as string[]).pop()} = req.query as {download?:"true"|"false" , filename?: string}
    res.set("Cross-Origin-Resource-Policy" , "cross-origin")
    if(download == "true"){
      res.setHeader("Content-Disposition" , `attachment; filename="${filename}" `)
    }
  return await s3Response(Body as NodeJS.ReadableStream , res)
})
app.all("/" , (req:express.Request , res:express.Response , next:express.NextFunction): express.Response=>{
    return res.status(200).json({message:"Done"})
})
app.post("/send-notification" ,async (req:express.Request , res:express.Response , next:express.NextFunction)=>{
    const token = req.body.token;
    console.log({token})
    await notificationService.sendNotification({
      token,
      notification:{
        title:"social App",
        body:"content"
      }
    })
  return res.status(200).json({message:"Done"})
})

app.use("/auth" , authenticationController)
app.use("/user" , userController)
app.use("/post" , postController)

app.use(globalErrorHandling)
