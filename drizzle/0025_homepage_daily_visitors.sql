CREATE TABLE IF NOT EXISTS `homepage_daily_visitors` (
  `day` text NOT NULL,
  `visitor_key` text NOT NULL,
  `support_seen` integer NOT NULL DEFAULT 0 CHECK (`support_seen` IN (0, 1)),
  `support_clicked` integer NOT NULL DEFAULT 0 CHECK (`support_clicked` IN (0, 1)),
  `qq_copied` integer NOT NULL DEFAULT 0 CHECK (`qq_copied` IN (0, 1)),
  PRIMARY KEY (`day`, `visitor_key`)
) WITHOUT ROWID;
