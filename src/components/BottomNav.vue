<script setup lang="ts">
// Barre du bas flottante, avec le scan en gros bouton au centre.
const side = [
  { to: '/', label: 'Pokédex', icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/>' },
  { to: '/suivis', label: 'Suivis', icon: '<path d="M6 3h11a1 1 0 0 1 1 1v17l-6.5-4L5 21V4a1 1 0 0 1 1-1Z"/>' },
  null,
  { to: '/stats', label: 'Stats', icon: '<path d="M5 20V11M12 20V5M19 20v-6"/>' },
  { to: '/compte', label: 'Compte', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>' },
]
</script>

<template>
  <nav class="nav" aria-label="Navigation principale">
    <template v-for="(i, k) in side" :key="k">
      <RouterLink
        v-if="i"
        :to="i.to"
        class="item"
        :exact-active-class="i.to === '/' ? 'on' : ''"
        :active-class="i.to === '/' ? '' : 'on'"
      >
        <!-- eslint-disable-next-line vue/no-v-html -->
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="i.icon" />
        <span>{{ i.label }}</span>
      </RouterLink>
      <RouterLink v-else to="/scan" class="scan" active-class="on" aria-label="Scanner une carte">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
          <rect x="8" y="8" width="8" height="8" rx="1" />
        </svg>
      </RouterLink>
    </template>
  </nav>
</template>

<style scoped>
.nav {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(var(--safe-b) + 12px);
  z-index: 20;
  width: min(520px, calc(100% - 24px));
  height: var(--nav-h);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  border-radius: 22px;
  background: var(--nav-bg);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
}
.item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 100%;
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--muted);
}
.item.on {
  color: var(--accent);
}
.scan {
  justify-self: center;
  width: 60px;
  height: 60px;
  margin-top: -30px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  display: grid;
  place-items: center;
  box-shadow:
    0 8px 20px var(--accent-soft),
    0 0 0 5px var(--bg);
  transition: transform 0.12s;
}
.scan:active {
  transform: scale(0.94);
}
.scan.on {
  box-shadow:
    0 8px 24px var(--accent),
    0 0 0 5px var(--bg);
}
</style>
