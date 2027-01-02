import { deliveryDays, parseProfile, parseShipping, paymentChoices } from "@fashionos/core";
import { deliveryTerms } from "./delivery";

type Section = { title: string; text: string };
interface Shop { name: string; shipping: unknown; payment: unknown; profile: unknown }

export const policyNames = { shipping: "Delivery and payment", returns: "Returns and exchange", privacy: "Privacy", terms: "Terms" } as const;
export type PolicyName = keyof typeof policyNames;

/** Plain statements of what this website does and what the seller has set. Nothing the seller has not said is promised for them. */
export function policy(name: PolicyName, shop: Shop): Section[] {
  const shipping = parseShipping(shop.shipping);
  const { returns, deliveryNote, privacy, terms } = parseProfile(shop.profile);
  const choices = paymentChoices(shop.payment);
  const days = deliveryDays(shipping);
  if (name === "shipping") {
    return [
      ...(deliveryNote ? [{ title: "From the shop", text: deliveryNote }] : []),
      { title: "Delivery charge", text: `${deliveryTerms(shop.shipping)} The exact charge is shown before you order.` },
      ...(days ? [{ title: "How long it takes", text: `Orders usually arrive in ${days}.` }] : []),
      { title: "Where we deliver", text: shipping.elsewhere ? "We deliver to pincodes across India." : "We deliver to selected pincodes. Check yours on any product page." },
      { title: "Following your order", text: "Use Track order with your order number and mobile number. Courier details appear there once the order is sent." },
      { title: "Payment", text: [
        choices.includes("COD") && "Pay in cash when your order arrives.",
        choices.includes("RAZORPAY") && `${choices.includes("COD") ? "Or pay" : "Pay"} online by UPI, card or net banking through Razorpay. Your order is confirmed as soon as the payment goes through.`,
        choices.includes("UPI") && `${choices.length > 1 ? "Or pay" : "Pay"} to our UPI ID with any UPI app. It is shown after you order, and we pack the order once your payment reaches us.`,
      ].filter(Boolean).join(" ") },
    ];
  }
  if (name === "returns") {
    return [
      { title: "Our policy", text: returns || "Please contact us before ordering if you need to know about returns or exchange." },
      ...(returns ? [{ title: "How to ask", text: "Open your order after it is delivered and choose Return or exchange. We will answer on the same page." }] : []),
      { title: "Changed your mind?", text: "Contact us before we pack your order and we can cancel it. If you have an account here, you can also cancel an order you have not paid for from your account." },
    ];
  }
  if (name === "privacy") {
    if (privacy) return [{ title: "", text: privacy }];
    return [
      { title: "What we keep", text: "Your name, mobile number and delivery address when you order; your name, number and message when you write to us; your stars and words when you review something you bought; the reference number if you pay by UPI; for online payment, the payment number Razorpay gives us, never your card or bank details; and, if you create an account, your saved address, wishlist and orders. Passwords are stored scrambled, so nobody can read them." },
      { title: "What it is for", text: "Only to deliver your order, answer you, show reviews and keep the records a shop needs. A review we approve is shown to everyone on this website with your first name. Your details are seen by the shop, by the service that runs this website, and by the courier who delivers to you." },
      { title: "Cookies", text: "This website uses cookies only to make it work: your cart, wishlist, recently viewed products, discount code, last order, sign-in, and your delivery details if you ask us to remember them. There are no advertising or tracking cookies." },
      { title: "Your choices", text: "You can remove details saved on your device from the account page. To see, correct or delete what the shop holds about you, contact us." },
    ];
  }
  if (terms) return [{ title: "", text: terms }];
  return [
    { title: "Ordering", text: `When you place an order you agree to buy the items from ${shop.name} at the price shown at checkout. We may cancel an order we cannot fulfil, and will tell you if we do.` },
    { title: "Prices and stock", text: "Prices and stock can change until you place your order. After that, your price stays the same." },
    { title: "Colours and sizes", text: "Photos can look a little different on each screen. Check the size guide where there is one, or ask us before ordering." },
    { title: "Cancelling and returns", text: "You can ask us to cancel until the order is packed. After that, our returns and exchange policy applies." },
  ];
}
