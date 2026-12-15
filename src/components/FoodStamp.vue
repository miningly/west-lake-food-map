<script setup lang="ts">
import { petal } from '../mapPin'

defineProps<{ kind: 'saved' | 'journal' }>()
</script>

<template>
  <svg class="food-stamp" viewBox="0 0 300 216" fill="none" stroke="currentColor"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="petal" transform="translate(53 8) scale(3.05)" stroke="none"
      :fill="kind === 'saved' ? '#E8DDFB' : '#FFE3CD'"/>
    <ellipse cx="150" cy="192" rx="77" ry="6" fill="#321A38" opacity=".13" stroke="none"/>
    <g stroke-width="4">
      <g v-if="kind === 'saved'">
        <!-- A noodle bowl, with the heart rising like steam. -->
        <path d="m149 58 99-41m-94 47 100-25" stroke-width="8"/>
        <path d="m151 57 97-40m-92 46 98-24" stroke="#FFAC47" stroke-width="2.6"/>
        <path d="M123 120V70q0-17 14-15 6-8 15-4 11-9 18 5v61" fill="#FFC454"/>
        <path d="M136 113V65m12 38V61m11 39V60" stroke-width="3"/>
        <path d="M172 114q-9-42 39-48 8 31-17 48" fill="#8DCA83"/>
        <path d="m179 104 22-25m-7 9-1-8" stroke-width="3"/>
        <path d="M80 118q-10-24 9-37c20-15 44 1 46 34" fill="#FFFDF6"/>
        <circle cx="105" cy="103" r="14" fill="#FFB635" stroke="none"/>
        <path d="M111 121c13-35 51-42 73-7M123 120q18-29 48-5" fill="#FFC454"/>
        <path d="M125 177v6q0 6 6 6h38q6 0 6-6v-6" fill="#FFFAF3"/>
        <path d="M73 113c4 39 34 68 77 68s73-29 77-68Z" fill="#FFFAF3"/>
        <path d="M83 137q18 41 67 41 47 0 66-41-20 33-66 33t-67-33" fill="#FFC7AE" stroke="none"/>
        <rect x="67" y="108" width="166" height="14" rx="7" fill="#FA562A"/>
        <path d="M120 139v5m60-5v5" stroke-width="7"/>
        <path d="M141 146q9 11 18 0"/>
        <path d="M108 149h7m70 0h7" stroke="#FF967F" stroke-width="6"/>
        <g class="stamp-accent">
          <path d="M92 60C50 47 59 13 81 25 91 2 134 17 92 60Z" fill="#FA5528"/>
          <path d="M96 25q6-6 10 1" stroke="#FFFAF3" stroke-width="3"/>
        </g>
      </g>
      <g v-else>
        <!-- Spiral-bound logbook and a check-in stamp. -->
        <g transform="rotate(-9 143 110)">
          <rect x="82" y="35" width="126" height="152" rx="17" fill="#321A38"/>
          <rect x="80" y="30" width="125" height="152" rx="16" fill="#FFFAF3"/>
          <rect x="80" y="24" width="125" height="149" rx="15" fill="#BDA3F7"/>
          <path d="M105 27v143" stroke-width="3"/>
          <g v-for="i in 5" :key="i" :transform="'translate(0 ' + (i * 25 + 20) + ')'">
            <circle cx="90" r="3" fill="#321A38"/>
            <path d="M90 0H71q-6 0-6-6t6-6h7"/>
          </g>
          <path d="M123 133h60m-60 13h35" stroke-width="5"/>
          <path d="M154 116c-6-7-29-23-29-44a29 29 0 1 1 58 0c0 21-23 37-29 44Z" fill="#FFF9EC"/>
          <path d="M137 72h34q-3 15-17 15t-17-15Z" fill="#FA5528" stroke-width="3"/>
          <path d="M145 65q3-3 0-7m8 7q3-3 0-7m8 7 13-7" stroke-width="3"/>
        </g>
        <g transform="rotate(22 218 95)" stroke-width="3.5">
          <path d="M208 52h19v77l-9 21-10-21Z" fill="#FFBF48"/>
          <path d="M208 53V43q0-9 10-9t9 9v10Zm0 76h19l-9 21Z" fill="#FFFAF3"/>
          <path d="M218 63v54" stroke-width="2.5"/>
        </g>
        <g class="stamp-accent">
          <path :d="petal" transform="translate(171 131)" fill="#F35225" stroke-width="3.5"/>
          <path d="m190 164 9 9 18-20" stroke="white" stroke-width="6"/>
        </g>
      </g>
      <path d="m44 73 4 12 11 4-11 4-4 12-4-12-11-4 11-4Z" fill="#FFC454" stroke-width="3"/>
      <path d="M258 114v20m-10-10h20M60 154l-9 7m6-19-14-1" stroke-width="4.5"/>
      <circle cx="235" cy="78" r="4" fill="currentColor" stroke="none"/>
    </g>
  </svg>
</template>
