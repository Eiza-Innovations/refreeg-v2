import type { S3Client } from "@aws-sdk/client-s3";

type PrefixedInput = {
  Key?: string;
  Prefix?: string;
  Delete?: { Objects?: { Key?: string }[] };
};

/** Confines a client to one folder of the bucket; callers keep using unprefixed keys. */
export function applyKeyPrefix(client: S3Client, folder: string | undefined) {
  const name = folder?.trim().replace(/^\/+|\/+$/g, "");
  if (!name) return;
  const prefix = `${name}/`;

  client.middlewareStack.add(
    (next, context) => async (args) => {
      const input = { ...(args.input as PrefixedInput) };
      const isList = context.commandName === "ListObjectsV2Command";

      if (input.Key !== undefined) input.Key = prefix + input.Key;
      if (isList) input.Prefix = prefix + (input.Prefix ?? "");
      if (input.Delete?.Objects) {
        input.Delete = {
          ...input.Delete,
          Objects: input.Delete.Objects.map((object) => ({
            ...object,
            Key: prefix + object.Key,
          })),
        };
      }

      const result = await next({ ...args, input });

      if (isList) {
        const output = result.output as { Contents?: { Key?: string }[] };
        output.Contents = output.Contents?.map((object) => ({
          ...object,
          Key: object.Key?.slice(prefix.length),
        }));
      }

      return result;
    },
    { step: "initialize", name: "keyPrefix" },
  );
}
