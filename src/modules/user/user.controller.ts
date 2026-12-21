import { NextFunction, Request, Response, Router } from "express";
import { authentication, authorization, responceFormatter, uploadMiddleware } from "../../middleware";
import { RoleEnum, TokenTypeEnum } from "../../common/enum";
import { userService } from "./user.service";
import { fileValidation, getIssuer, localFileUpload, objectId } from "../../common/utils";
import { IFileType } from "../../common/types";
import { IResponse, IUser } from "../../common/interface";

const router = Router({strict:true , caseSensitive: true});

router.post("/profile-image" ,
    authentication(),
    responceFormatter(
    async (req:Request , res:Response , next:NextFunction):Promise<IResponse<string>>=>{
        const url = await userService.profileImage(req.body, req.user)
        return {data : url}
}
))

router.post("/profile-cover-image" ,
    authentication(),
    uploadMiddleware({
        multerMiddleware : localFileUpload({}).array("attachments" , 3),
        customPath : "User" , 
        validation : fileValidation.image
    }),
    responceFormatter(
    async (req:Request , res:Response , next:NextFunction):Promise<IResponse<IUser>>=>{
        const account = await userService.profileImageCover(req.files as IFileType[] , req.user)
        return {data : account}
}
))

router.get("/" ,
    authentication(),
    responceFormatter(
    async (req:Request , res:Response , next:NextFunction)=>{
        const data = await userService.profile(req.user)
        return data
}
))

router.patch("/" ,
    authentication(),
    authorization(RoleEnum.USER),
    responceFormatter(
    async (req:Request , res:Response , next:NextFunction)=>{
        const data = await userService.update(req.user , req.body)
        return data
}
))

router.post("/rotate_token" ,
    authentication(TokenTypeEnum.REFRESH),
    responceFormatter(
    async (req:Request , res:Response , next:NextFunction)=>{
        const data = await userService.rotate_token(req.payload , req.user , getIssuer(req))
        return data
}
))

router.post("/logout" ,
    authentication(),
    responceFormatter(
    async (req:Request , res:Response , next:NextFunction)=>{
        const data = await userService.logout(req.payload , req.user , req.body)
        return data
}
))

export default router;