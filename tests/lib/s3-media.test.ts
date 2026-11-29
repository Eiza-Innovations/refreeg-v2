import { getMediaUrl, isProxyMediaUrl } from "@/lib/s3/media";

describe("getMediaUrl", () => {
  it("requests the clean presentation for existing cause images", () => {
    expect(getMediaUrl("uploads/causes/user/cause/images/portrait.jpg")).toBe(
      "/api/s3/image?key=uploads%2Fcauses%2Fuser%2Fcause%2Fimages%2Fportrait.jpg&presentation=clean-v3",
    );
  });

  it("does not transform unrelated media", () => {
    expect(getMediaUrl("uploads/profiles/user/images/avatar.jpg")).toBe(
      "/api/s3/image?key=uploads%2Fprofiles%2Fuser%2Fimages%2Favatar.jpg",
    );
  });

  it("requests the clean presentation for wishlist and wishlist-item images so the optimizer can resize them", () => {
    expect(
      getMediaUrl("uploads/wishlist-items/user/item/images/desk.jpg"),
    ).toBe(
      "/api/s3/image?key=uploads%2Fwishlist-items%2Fuser%2Fitem%2Fimages%2Fdesk.jpg&presentation=clean-v3",
    );
    expect(getMediaUrl("uploads/wishlists/user/list/images/cover.jpg")).toBe(
      "/api/s3/image?key=uploads%2Fwishlists%2Fuser%2Flist%2Fimages%2Fcover.jpg&presentation=clean-v3",
    );
  });

  it("returns public files as-is and drops root paths not in public/", () => {
    expect(getMediaUrl("/placeholder.jpg")).toBe("/placeholder.jpg");
    expect(getMediaUrl("/Support.png")).toBe("");
  });
});

describe("isProxyMediaUrl", () => {
  it("marks S3 proxy and S3-hosted URLs as unoptimized", () => {
    expect(isProxyMediaUrl("/api/s3/image?key=uploads%2Fcauses%2Fx.jpg")).toBe(
      true,
    );
    expect(
      isProxyMediaUrl(
        "https://refreeg-media.s3.us-east-1.amazonaws.com/uploads/causes/x.jpg",
      ),
    ).toBe(true);
    expect(isProxyMediaUrl("/icons/placeholder.svg")).toBe(false);
  });

  it("lets the optimizer consume streaming presentations", () => {
    expect(isProxyMediaUrl("/api/s3/image?key=x&presentation=raw")).toBe(false);
    expect(isProxyMediaUrl("/api/s3/image?key=x&presentation=clean-v3")).toBe(
      false,
    );
  });
});
