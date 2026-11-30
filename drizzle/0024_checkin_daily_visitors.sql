CREATE TABLE IF NOT EXISTS `checkin_daily_visitors` (
  `day` text NOT NULL,
  `visitor_key` text NOT NULL,
  `clicked` integer NOT NULL DEFAULT 0 CHECK (`clicked` IN (0, 1)),
  PRIMARY KEY (`day`, `visitor_key`)
) WITHOUT ROWID;
