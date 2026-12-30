import { Prisma, withStore, type Tx } from "@fashionos/db";
import { z } from "zod";
import { CatalogueError, rupeesToPaise, type Shop } from "./catalogue";
import { couponDiscount, normaliseCode } from "./coupon-rules";
import { formatPaise } from "./money";
import { isId } from "./ids";

const MAX_COUPONS = 50;

const couponSchema = z.object({
  code: z.string().transform(normaliseCode)
    .pipe(z.string().regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers")),
  type: z.enum(["PERCENT", "FLAT"]),
  value: z.string().trim().min(1, "Enter the discount"),
  minOrder: z.string().trim().default(""),
  usageLimit: z.string().trim().regex(/^\d{0,6}$/, "Enter a whole number").default(""),
});

export function listCoupons(storeId: string) {
  return withStore(storeId, (tx) => tx.coupon.findMany({ orderBy: [{ isActive: "desc" }, { code: "asc" }], take: MAX_COUPONS }));
}

export async function createCoupon(shop: Shop, input: unknown) {
  const parsed = couponSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new CatalogueError(issue?.message ?? "Check the form", String(issue?.path[0]));
  }
  const { code, type, value, minOrder, usageLimit } = parsed.data;
  const amount = (text: string, field: string) => {
    try {
      return rupeesToPaise(text);
    } catch {
      throw new CatalogueError("Enter an amount such as 100 or 99.50", field);
    }
  };
  let discount: number;
  if (type === "PERCENT") {
    discount = Number(value);
    if (!Number.isInteger(discount) || discount < 1 || discount > 90) throw new CatalogueError("Enter a percentage from 1 to 90", "value");
  } else {
    discount = amount(value, "value");
    if (!discount) throw new CatalogueError("The discount must be more than zero", "value");
  }
  await withStore(shop.id, async (tx) => {
    // One at a time per shop, so two saves cannot both take the last place.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"coupons:" + shop.id}))::text`;
    if ((await tx.coupon.count()) >= MAX_COUPONS) throw new CatalogueError(`A shop can have ${MAX_COUPONS} codes. Delete an old one.`);
    await tx.coupon.create({
      data: {
        storeId: shop.id, code, type, value: discount,
        minOrderPaise: minOrder ? amount(minOrder, "minOrder") : 0,
        usageLimit: Number(usageLimit) || null,
      },
    });
  }).catch((error) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new CatalogueError("You already have that code", "code");
    }
    throw error;
  });
}

export async function setCouponActive(shop: Shop, couponId: string, isActive: boolean) {
  if (!isId(couponId)) return;
  await withStore(shop.id, (tx) => tx.coupon.updateMany({ where: { id: couponId }, data: { isActive: isActive === true } }));
}

/** Past orders keep their discount; they just stop pointing at the code. */
export async function deleteCoupon(shop: Shop, couponId: string) {
  if (!isId(couponId)) return;
  await withStore(shop.id, async (tx) => {
    await tx.order.updateMany({ where: { couponId }, data: { couponId: null } });
    await tx.coupon.deleteMany({ where: { id: couponId } });
  });
}

/** The code a shopper typed against their cart: either a saving, or why not. */
export async function applyCoupon(tx: Tx, code: string, subtotalPaise: number) {
  const coupon = await tx.coupon.findFirst({ where: { code: normaliseCode(code), isActive: true } });
  if (!coupon) return { error: "That code is not valid" } as const;
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return { error: "That code has been used up" } as const;
  if (subtotalPaise < coupon.minOrderPaise) {
    return { error: `Add ${formatPaise(coupon.minOrderPaise - subtotalPaise)} more to use ${coupon.code}` } as const;
  }
  return { coupon, discountPaise: couponDiscount(coupon, subtotalPaise) } as const;
}
