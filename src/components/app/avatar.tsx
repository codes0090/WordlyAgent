import { useQuery } from "@tanstack/react-query";
import { avatarQuery } from "@/lib/data";
import { initials } from "@/lib/domain";
import { cn } from "@/lib/utils";

/** The signed-in person's photo, or their initials when they have none. */
export function UserAvatar({ name, path, className }: { name: string; path: string | null; className?: string }) {
  const { data: url } = useQuery(avatarQuery(path));
  return (
    <div className={cn("grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-violet font-bold text-primary-foreground", className)}>
      {url ? <img src={url} alt={`${name}'s profile photo`} className="h-full w-full object-cover" /> : initials(name)}
    </div>
  );
}
