ALTER TABLE "Notification" ADD COLUMN "reminderId" TEXT;
CREATE UNIQUE INDEX "Notification_reminderId_key" ON "Notification"("reminderId");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_reminderId_fkey"
  FOREIGN KEY ("reminderId") REFERENCES "Reminder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
