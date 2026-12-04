import Image from "next/image";

export function AxiosMark({ size = 32, badge = false }: { size?: number; badge?: boolean }) {
  const mark = (
    <Image
      src="/ask-axios-mark.png"
      alt=""
      width={badge ? size - 6 : size}
      height={badge ? size - 6 : size}
      unoptimized
      className="shrink-0 object-contain"
    />
  );
  if (!badge) return mark;
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className="inline-grid shrink-0 place-items-center rounded-full border border-brand-border bg-white">
      {mark}
    </span>
  );
}
