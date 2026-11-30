CREATE TABLE registros (
  proprietario TEXT NOT NULL,
  tipo TEXT NOT NULL,
  id TEXT NOT NULL,
  dados TEXT NOT NULL,
  PRIMARY KEY (proprietario, tipo, id)
);
