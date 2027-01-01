/** Under a category's name. An empty one is shown too: the seller chose to. */
export const pieces = (count: number) => (count ? `${count} ${count === 1 ? "piece" : "pieces"}` : "Coming soon");
