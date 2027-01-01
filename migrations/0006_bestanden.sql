-- 3D-bestanden die via de koppeling binnenkomen, in stukken (een rij mag niet groot zijn).
CREATE TABLE IF NOT EXISTS bestanden (id TEXT NOT NULL, nr INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, nr));
