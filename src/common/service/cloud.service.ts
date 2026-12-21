import { CompleteMultipartUploadCommandOutput, DeleteObjectCommand, DeleteObjectCommandOutput, DeleteObjectsCommand, DeleteObjectsCommandOutput, GetObjectCommand, GetObjectCommandOutput, ListObjectsV2Command, ListObjectsV2CommandOutput, ObjectCannedACL, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { APP_NAME, AWS_ACCESS_KEY_ID, AWS_BUCKET_NAME, AWS_EXPIRES_IN, AWS_REGION, AWS_SECRET_ACCESS_KEY } from "../../config"
import { BadReaquestException } from "../exceptions"
import { randomUUID } from "node:crypto"
import { IFileType } from "../types"
import { Progress, Upload } from "@aws-sdk/lib-storage"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"



export class CloudService {

    private client: S3Client
    constructor() {
        this.client = new S3Client({
            region: AWS_REGION,
            credentials: {
                accessKeyId: AWS_ACCESS_KEY_ID,
                secretAccessKey: AWS_SECRET_ACCESS_KEY
            }
        })
    }
    private generateKey({path="general" , file}:{path?:string , file:IFileType}){
        return`${APP_NAME}/${path}/${randomUUID()}_${file.originalname}`
    }
    async uploadAsset({ 
        Bucket = AWS_BUCKET_NAME, 
        ACL = ObjectCannedACL.private, 
        path = "general", 
        file, 
    }: {
            Bucket?: string, 
            ACL?: ObjectCannedACL, 
            path?: string, 
            file: Express.Multer.File, 
    }): Promise<string> {
        const command = new PutObjectCommand({
            Bucket,
            ACL,
            Key: this.generateKey({ path, file }),
            Body: file.buffer,
            ContentType: file.mimetype
        })
        if (!command.input.Key) {
            throw new BadReaquestException("Failed to upload this asset")
        }
        await this.client.send(command)
        return command.input.Key

    }

    async uploadLargeAsset({ 
        Bucket = AWS_BUCKET_NAME, 
        ACL = ObjectCannedACL.private, 
        path = "general", 
        file, 
        partSize = 5
    }: {
            Bucket?: string, 
            ACL?: ObjectCannedACL, 
            path?: string, 
            file: Express.Multer.File, 
            partSize?:number
    }): Promise<CompleteMultipartUploadCommandOutput> {
        const upload = new Upload({
            client: this.client,
            params:{
                Bucket,
                ACL,
                Key: this.generateKey({ path, file }),
                Body: file.buffer,
                ContentType: file.mimetype
            },
            partSize : partSize * 1024 * 1024
        })
        upload.on("httpUploadProgress", (process :Progress)=>{
            console.log(`file is load: ${((process.loaded as number)/(process.total as number)) * 100}`);
            
        })
        return await upload.done()
    }

    async uploadAssets({ 
        Bucket = AWS_BUCKET_NAME, 
        ACL = ObjectCannedACL.private, 
        path = "general", 
        files, 
    }: {
        Bucket?: string, 
        ACL?: ObjectCannedACL, 
        path?: string, 
        files: IFileType[], 
    }): Promise<string[]> {
        return await Promise.all(files.map(file=> this.uploadAsset({ Bucket, ACL, path, file})))
    }
    async uploadLargeAssets({ 
        Bucket = AWS_BUCKET_NAME, 
        ACL = ObjectCannedACL.private, 
        path = "general", 
        files,
        partSize = 5
    }: {
        Bucket?: string, 
        ACL?: ObjectCannedACL, 
        path?: string, 
        files: IFileType[], 
        partSize? : number
    }): Promise<string[]> {
        const result = await Promise.all(files.map(file=> this.uploadLargeAsset({ Bucket, ACL, path, file, partSize})))
        return result.map((el)=>el.Key) as string[]
    }

    async getAsset({ 
        Bucket = AWS_BUCKET_NAME, 
        Key 
    }: {
            Bucket?: string, 
            Key: string,
    }): Promise<GetObjectCommandOutput> {
        const command = new GetObjectCommand({
            Bucket,
            Key
        })
        return await this.client.send(command)
    }
    async deleteAsset({ 
        Bucket = AWS_BUCKET_NAME, 
        Key 
    }: {
            Bucket?: string, 
            Key: string,
    }): Promise<DeleteObjectCommandOutput> {
        const command = new DeleteObjectCommand({
            Bucket,
            Key
        })
        return await this.client.send(command)
    }
    async deleteAssets({ 
        Bucket = AWS_BUCKET_NAME, 
        Keys 
    }: {
            Bucket?: string, 
            Keys: string[],
    }): Promise<DeleteObjectsCommandOutput> {
        const command = new DeleteObjectsCommand({
            Bucket,
            Delete:{
                Objects :Keys.map(Key => {return { Key : Key}})
            }
        })
        return await this.client.send(command)
    }

    async listFolderDir({
        Bucket = AWS_BUCKET_NAME,
        prefix
    }: {
        Bucket?: string,
        prefix: string
    }): Promise<ListObjectsV2CommandOutput> {
        const command = new ListObjectsV2Command({
            Bucket,
            Prefix: `${APP_NAME}/${prefix}`
        })
        return await this.client.send(command)
    }

    async deleteFolderByPrefix({
        Bucket = AWS_BUCKET_NAME,
        prefix
    }: {
        Bucket?: string,
        prefix: string
    }): Promise<DeleteObjectsCommandOutput> {
        const {Contents} = await this.listFolderDir({ Bucket, prefix });
        const Keys = Contents?.map((ele) => ele.Key as string)|| []
        return await this.deleteAssets({ Bucket, Keys })
    }

    async createPreSignedUploadLink({
        Bucket = AWS_BUCKET_NAME,
        path = "general",
        Originalname,
        ContentType,
        expiresIn = AWS_EXPIRES_IN
    }: {
        Bucket?: string,
        path?: string,
        Originalname: string,
        ContentType: string,
        expiresIn?: number
    }): Promise<{ Key: string, url: string }> {

        const command = new PutObjectCommand({
            Bucket,
            Key: `${APP_NAME}/${path}/${randomUUID()}__${Originalname}`,
            ContentType
        })
        if (!command.input.Key) {
            throw new BadReaquestException("Fail to upload this asset")
        }
        const url = await getSignedUrl(this.client, command, { expiresIn })
        return { url, Key: command.input.Key }
    }

async createPreSignedFetchLink({
        Bucket = AWS_BUCKET_NAME,
        Key,
        expiresIn = AWS_EXPIRES_IN,
        download = "false",
        filename
    }: {
        Bucket?: string,
        Key: string,
        expiresIn?: number,
        download?: "true" | "false",
        filename?: string | undefined
    }): Promise<string> {

        const command = new GetObjectCommand({
            Bucket,
            Key,
            ResponseContentDisposition: download === "true" ? `attachment; filename="${filename || Key.split("/").pop()}"` : undefined,
        })

        const url = await getSignedUrl(this.client, command, { expiresIn })
        return url

    }
}



export const cloudService = new CloudService()