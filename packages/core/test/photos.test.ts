import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, disconnectDb } from "@fashionos/db";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addProductImage, createCategory, createProduct, deleteProduct, getProduct, removeProductImage, requireShop, setCategoryImage, type Shop } from "../src/catalogue";
import { deleteBanner, saveBanner, setBannerImage } from "../src/home";
import { photoMbUsed } from "../src/photos";
import { getLimits, showMb } from "../src/plans";
import { setProfileImage } from "../src/profile";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `photos-${Date.now().toString(36)}`;
let shop: Shop;
let folder: string;
let photo: Uint8Array;
let productId: string;

beforeAll(async () => {
  // A folder of its own, and never the real photo storage.
  for (const name of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) vi.stubEnv(name, "");
  folder = await mkdtemp(join(tmpdir(), "photos-"));
  vi.stubEnv("MEDIA_DIR", folder);
  photo = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#8f2a56" } }).png().toBuffer();
  await admin.user.create({ data: { id: slug, name: "s", email: `${slug}@example.test` } });
  await createStore(slug, { name: "Photos", slug });
  shop = await requireShop(slug, slug);
  productId = (await createProduct(shop, { title: "Kurti" }, [{ price: "10", stock: "1" }])).id;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { recursive: true, force: true });
  await admin.$disconnect();
  await disconnectDb();
});

const saved = () => admin.storedPhoto.findMany({ where: { storeId: shop.id } });
const files = () => readdir(join(folder, shop.id)).catch(() => []);

describe("room for photos", () => {
  it("counts every kind of photo, and stops counting when it is removed", async () => {
    await addProductImage(shop, productId, photo);
    await addProductImage(shop, productId, photo);
    const category = await createCategory(shop, "Kurtis");
    await setCategoryImage(shop, category.id, photo);
    await setCategoryImage(shop, category.id, photo); // replaces the first
    await setProfileImage(slug, slug, "logo", photo);
    const banner = await saveBanner(slug, slug, "", { heading: "Sale", link: "/shop" });
    await setBannerImage(slug, slug, banner, photo);
    expect(await saved()).toHaveLength(5);
    expect(await files()).toHaveLength(10);
    expect((await saved()).every((p) => p.bytes > 0)).toBe(true);
    expect(await photoMbUsed(shop.id)).toBeGreaterThan(0);

    const product = (await getProduct(shop.id, productId))!;
    await removeProductImage(shop, productId, product.images[0]!.id);
    await setCategoryImage(shop, category.id, null);
    await setProfileImage(slug, slug, "logo", null);
    await deleteBanner(slug, slug, banner);
    expect(await saved()).toHaveLength(1);
    await deleteProduct(shop, productId);
    expect(await saved()).toHaveLength(0);
    expect(await files()).toHaveLength(0);
    expect(await photoMbUsed(shop.id)).toBe(0);
  });

  it("refuses a photo when the plan's room is full, and keeps nothing of it", async () => {
    productId = (await createProduct(shop, { title: "Gown" }, [{ price: "10", stock: "1" }])).id;
    await admin.storedPhoto.create({ data: { key: `${slug}-big`, storeId: shop.id, bytes: 1024 * 1024 * 1024 } });
    await expect(addProductImage(shop, productId, photo)).rejects.toThrow("Your 1 GB for photos is full");
    await expect(setProfileImage(slug, slug, "logo", photo)).rejects.toThrow("is full");
    expect(await files()).toHaveLength(0);
    // More room for this one shop.
    await admin.store.update({ where: { id: shop.id }, data: { planOverrides: { photoMb: 2048 } } });
    shop = await requireShop(slug, slug);
    await addProductImage(shop, productId, photo);
    expect(await saved()).toHaveLength(2);
  });

  it("gives plans saved before this their room, and shows it in words", () => {
    expect(getLimits({ plan: { limits: { products: 1, staffLogins: 1, themes: 1, allPages: false, versionHistory: false, whatsapp: false, fullReports: false } }, planOverrides: {} }).photoMb).toBe(1024);
    expect([0, 0.2, 850, 1024, 1536, 20480].map(showMb)).toEqual(["0 MB", "1 MB", "850 MB", "1 GB", "1.5 GB", "20 GB"]);
  });
});
