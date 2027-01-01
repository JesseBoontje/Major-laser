-- Koppeling met Claude (MCP): aangemelde programma's, eenmalige codes en toegangssleutels (alleen als hash).
CREATE TABLE IF NOT EXISTS mcp_sleutels (hash TEXT PRIMARY KEY, soort TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}', verloopt INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS mcp_sleutels_soort ON mcp_sleutels(soort, verloopt);
