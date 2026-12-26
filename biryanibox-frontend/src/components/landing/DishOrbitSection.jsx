import React, { useMemo, useState } from "react";
import { DishOrbitCarousel } from "../ui/dish-orbit-carousel";
import { useCart, useOrders } from "../../context/useContextHooks";
import { MOCK_MENU } from "../../context/menuData";
import {
  getDishMeta,
  selectDomainShowcaseItems,
  splitDisplayTitle,
} from "../../data/turntableMeta";
import { resolveMenuImage } from "../../utils/menuImage";

// Rich royal maroon / gold / crimson-friendly accents for the morphing orbit arc
const DISH_ACCENTS = [
  "#f2c438", // saffron gold
  "#e05252", // kashmiri crimson
  "#f59e0b", // amber spice
  "#e8b44d", // turmeric honey
  "#d96b43", // tandoor terracotta
  "#c9973e", // antique brass
];

const formatINR = (amount) => {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(0)}`;
};

export default function DishOrbitSection({ onExploreMenu }) {
  const { menu } = useOrders();
  const { addToCart } = useCart();
  const [addedName, setAddedName] = useState("");

  const sourceMenu = menu && menu.length > 0 ? menu : MOCK_MENU;

  const showcaseItems = useMemo(
    () => selectDomainShowcaseItems(sourceMenu, 8),
    [sourceMenu]
  );

  const dishes = useMemo(
    () =>
      showcaseItems.map((item, idx) => {
        const parts = splitDisplayTitle(item.name);
        const meta = getDishMeta(item);
        const rawRating = Number(item.rating || 4.8);
        const likesBase = 180 + ((idx * 37) % 190);
        return {
          title: parts.topLine || String(item.category || "Signature"),
          subtitle: parts.bottomLine || item.name,
          image: resolveMenuImage(item, { preferLocal: true }),
          alt: item.name,
          eyebrow: `#${idx + 1} · ${String(item.category || meta.eyebrow || "Signature").toUpperCase()} · ${formatINR(item.price)}`,
          label: item.name,
          rating: Number.isFinite(rawRating) && rawRating > 0 ? Math.min(5, rawRating) : 4.8,
          chef: "Royal Dum Kitchen",
          kitchen: "AOTMS ERP · Vijayawada",
          description:
            item.description ||
            item.desc ||
            meta.tagline ||
            "Slow-crafted daily with freshly stone-ground spices and heirloom ingredients.",
          likes: likesBase,
          ingredients: (meta.callouts || []).map((c) => c.name).slice(0, 5),
          accent: DISH_ACCENTS[idx % DISH_ACCENTS.length],
          _raw: item,
        };
      }),
    [showcaseItems]
  );

  const handleOrder = (dish) => {
    const item = dish._raw;
    if (!item) return;
    const id = item._id || item.id;
    addToCart({
      id,
      _id: id,
      name: item.name,
      category: item.category,
      price: Number(item.price || 0),
      image: item.image,
      image_url: item.image_url,
    });
    setAddedName(item.name);
    setTimeout(() => setAddedName(""), 1600);
  };

  if (!dishes.length) return null;

  return (
    <section
      id="top"
      aria-label="AOTMS ERP Signature Dish Orbit Carousel"
      style={{ position: "relative" }}
    >
      <DishOrbitCarousel
        dishes={dishes}
        height="100svh"
        topOffset={68}
        hideTopBar
        loop={false}
        playLabel="View Menu"
        orderLabel={addedName ? "Added ✓" : "Order Dish"}
        onPlay={() => {
          if (onExploreMenu) {
            onExploreMenu();
          } else {
            document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
          }
        }}
        onOrder={handleOrder}
      />
    </section>
  );
}
