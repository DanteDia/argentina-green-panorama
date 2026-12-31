import type { MetadataRoute } from "next";
import { robots } from "@/lib/robots";

export default function Robots(): MetadataRoute.Robots {
  return robots();
}
