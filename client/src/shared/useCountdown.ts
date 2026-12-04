import { computed, onBeforeUnmount, ref, type ComputedRef } from "vue";

export function useCountdown(endsAt: () => number | null): ComputedRef<number | null> {
  const now = ref(Date.now());
  const timer = setInterval(() => {
    now.value = Date.now();
  }, 1000);
  onBeforeUnmount(() => clearInterval(timer));

  return computed(() => {
    const end = endsAt();
    return end === null ? null : Math.max(0, Math.ceil((end - now.value) / 1000));
  });
}

export function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${minutes} min ${String(seconds).padStart(2, "0")} s` : `${seconds} s`;
}
