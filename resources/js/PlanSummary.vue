<script setup lang="ts">
import { fields, labels, type Data } from "./rooms";
defineProps<{ data: Data }>();
</script>
<template>
    <dl>
        <template v-for="(label, k) in fields" :key="k"
            ><div v-if="data[k]">
                <dt>{{ label }}</dt>
                <dd>
                    {{
                        k === "schedule"
                            ? labels[data[k]]
                            : k === "access"
                              ? data[k] === "staff"
                                  ? "المشرف والإدارة فقط"
                                  : "قراءة للأعضاء"
                              : data[k]
                    }}
                </dd>
            </div></template
        >
    </dl>
</template>
