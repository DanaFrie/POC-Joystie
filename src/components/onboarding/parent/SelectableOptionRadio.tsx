/** Radio indicator — matches pick-first-child card (Figma 12703:42220). */
export function SelectableOptionRadio({
  selected,
  animate = false,
}: {
  selected: boolean;
  /** Keep the dot mounted and fade/scale it instead of mounting on select. */
  animate?: boolean;
}) {
  return (
    <span
      className="relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center"
      aria-hidden
    >
      <span className="relative h-6 w-6 overflow-hidden rounded-xl bg-[#3A514F]">
        {animate ? (
          <span
            className="absolute left-[7px] top-[7px] h-[10px] w-[10px] rounded-full bg-[#1BECAE]"
            style={{
              opacity: selected ? 1 : 0,
              transform: selected ? 'scale(1)' : 'scale(0.5)',
              transition: 'opacity 180ms ease-out, transform 180ms ease-out',
            }}
          />
        ) : selected ? (
          <span className="absolute left-[7px] top-[7px] h-[10px] w-[10px] rounded-full bg-[#1BECAE]" />
        ) : null}
      </span>
    </span>
  );
}
