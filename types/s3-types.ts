export type S3EntityType =
  | "profiles"
  | "causes"
  | "petitions"
  | "kyc"
  | "organizations"
  | "wishlist-items"
  | "emails";

export type S3MediaType = "images" | "videos" | "documents";

export type S3ReadPolicy = {
  access: "public" | "private";
  entityType: string;
  ownerId: string;
  key: string;
};

export type S3EntityRule = {
  allowUpload: boolean;
  ownedByUser: boolean;
  allowPrefixDelete: boolean;
  publicMediaTypes: readonly S3MediaType[];
  privateMediaTypes?: readonly S3MediaType[];
  /** Allows shorter `uploads/kyc/<userId>/<filename>` paths without mediaType segment. */
  allowFlatPrivateKey?: boolean;
};

export type UploadRequest = {
  entityType: string;
  mediaType: string;
  entityId?: string;
  contentType: string;
  size: number;
};
