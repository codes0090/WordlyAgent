import { BarChart3, Bot, Code2, Database, FileText, Globe, Headphones, Mail, PenLine, Search, ShoppingCart, TrendingUp, type LucideIcon } from "lucide-react";
import type { Tone } from "@/components/app/kit";

export const agentIcons: Record<string, LucideIcon> = { Bot, Headphones, Search, ShoppingCart, Mail, BarChart3, PenLine, FileText, TrendingUp, Code2, Database, Globe };
export const agentIconNames = Object.keys(agentIcons);
export const tones: Tone[] = ["violet", "blue", "cyan", "green", "orange", "pink"];

export function iconFor(name: string): LucideIcon {
  return agentIcons[name] ?? Bot;
}
export function toneFor(name: string): Tone {
  return tones.find((t) => t === name) ?? "violet";
}
