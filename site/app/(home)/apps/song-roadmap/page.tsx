import type { Metadata } from "next";
import { AppPage } from "@/components/apps/app-page";
import { SongRoadmap } from "@/components/apps/song-roadmap";
import { getApp } from "@/lib/apps";

const app = getApp("song-roadmap");

export const metadata: Metadata = {
  title: `${app.title} · tonal`,
  description: app.description,
};

export default function Page() {
  return (
    <AppPage slug={app.slug}>
      <SongRoadmap />
    </AppPage>
  );
}
