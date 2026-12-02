"use client";

import { useCallback, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ComposeAnnouncement } from "@/components/admin/email/ComposeAnnouncement";
import { TriggersTable } from "@/components/admin/email/TriggersTable";
import { AnnouncementHistory } from "@/components/admin/email/AnnouncementHistory";

export function EmailAdminTabs() {
  const [tab, setTab] = useState("compose");
  const [editingId, setEditingId] = useState<string | null>(null);

  const editAnnouncement = useCallback((id: string) => {
    setEditingId(id);
    setTab("compose");
  }, []);

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList variant="pill">
        <TabsTrigger variant="pill" value="compose">
          Compose
        </TabsTrigger>
        <TabsTrigger variant="pill" value="triggers">
          Triggers
        </TabsTrigger>
        <TabsTrigger variant="pill" value="history">
          History
        </TabsTrigger>
      </TabsList>
      <TabsContent value="compose">
        <ComposeAnnouncement
          editingId={editingId}
          onDone={() => {
            setEditingId(null);
            setTab("history");
          }}
          onStopEditing={() => setEditingId(null)}
        />
      </TabsContent>
      <TabsContent value="triggers">
        <TriggersTable />
      </TabsContent>
      <TabsContent value="history">
        <AnnouncementHistory onEdit={editAnnouncement} />
      </TabsContent>
    </Tabs>
  );
}
