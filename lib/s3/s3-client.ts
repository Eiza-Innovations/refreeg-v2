import { S3Client } from "@aws-sdk/client-s3";
import { applyKeyPrefix } from "./key-prefix";

const region = process.env.AWS_REGION || "us-east-1";

export const s3Client = new S3Client({
  region,
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

applyKeyPrefix(s3Client, process.env.AWS_S3_KEY_PREFIX);
