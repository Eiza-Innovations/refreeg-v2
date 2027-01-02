/**
 * @jest-environment node
 */
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { applyKeyPrefix } from "@/lib/s3/key-prefix";

const LIST_XML = `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>staging/uploads/a.jpg</Key></Contents></ListBucketResult>`;

function makeClient(folder?: string) {
  const requests: { path: string; query: any; body: string }[] = [];
  const client = new S3Client({
    region: "us-east-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
    requestChecksumCalculation: "WHEN_REQUIRED",
    requestHandler: {
      handle: async (request: any) => {
        requests.push({
          path: request.path,
          query: request.query,
          body: String(request.body ?? ""),
        });
        const { Readable } = await import("stream");
        const isList = request.query?.["list-type"] === "2";
        return {
          response: {
            statusCode: 200,
            headers: {},
            body: Readable.from([isList ? LIST_XML : ""]),
          },
        };
      },
    },
  });
  applyKeyPrefix(client, folder);
  return { client, requests };
}

const target = { Bucket: "media", Key: "uploads/a.jpg" };

describe("applyKeyPrefix", () => {
  it("puts uploads and deletes inside the folder", async () => {
    const { client, requests } = makeClient("staging");

    await client.send(new PutObjectCommand({ ...target, Body: "x" }));
    await client.send(new DeleteObjectCommand(target));
    await client.send(
      new DeleteObjectsCommand({
        Bucket: "media",
        Delete: { Objects: [{ Key: "uploads/a.jpg" }] },
      }),
    );

    expect(requests[0].path).toBe("/staging/uploads/a.jpg");
    expect(requests[1].path).toBe("/staging/uploads/a.jpg");
    expect(requests[2].body).toContain("<Key>staging/uploads/a.jpg</Key>");
  });

  it("lists only the folder and returns unprefixed keys", async () => {
    const { client, requests } = makeClient("/staging/");

    const listed = await client.send(
      new ListObjectsV2Command({ Bucket: "media", Prefix: "uploads/" }),
    );

    expect(requests[0].query.prefix).toBe("staging/uploads/");
    expect(listed.Contents?.map((item) => item.Key)).toEqual(["uploads/a.jpg"]);
  });

  it("signs URLs for the folder without changing the command", async () => {
    const { client } = makeClient("staging");
    const command = new GetObjectCommand(target);

    const first = await getSignedUrl(client, command);
    const second = await getSignedUrl(client, new PutObjectCommand(target));

    expect(new URL(first).pathname).toBe("/staging/uploads/a.jpg");
    expect(new URL(second).pathname).toBe("/staging/uploads/a.jpg");
    expect(command.input.Key).toBe("uploads/a.jpg");
  });

  it("leaves keys alone when no folder is set", async () => {
    const { client, requests } = makeClient(undefined);

    await client.send(new DeleteObjectCommand(target));

    expect(requests[0].path).toBe("/uploads/a.jpg");
  });
});
