-- SELECT
SELECT * FROM usuarios;
SELECT * FROM contas;
SELECT * FROM transacoes;
SELECT nome, email FROM usuarios;
SELECT id, saldo FROM contas;
SELECT * FROM usuarios WHERE id = 1;
SELECT * FROM contas WHERE saldo < 100;
SELECT * FROM transacoes WHERE valor > 50;

-- ORDER BY
SELECT * FROM usuarios ORDER BY nome ASC;
SELECT * FROM contas ORDER BY saldo DESC;
SELECT * FROM transacoes ORDER BY data DESC;

-- INSERT
INSERT INTO usuarios (nome, email, senha) VALUES ('Pedro', 'pedro@email.com', '1234');
INSERT INTO contas (usuario_id, saldo) VALUES (1, 500);
INSERT INTO transacoes (conta_origem, conta_destino, valor) VALUES (1, 2, 100);

-- UPDATE
UPDATE contas SET saldo = saldo - 100 WHERE id = 1;
UPDATE contas SET saldo = saldo + 100 WHERE id = 2;
UPDATE usuarios SET nome = 'João da Silva' WHERE id = 1;

-- DELETE
DELETE FROM usuarios WHERE id = 3;
DELETE FROM contas WHERE usuario_id = 1;
DELETE FROM transacoes WHERE id = 10;

-- TRUNCATE (limpar tudo)
TRUNCATE TABLE usuarios RESTART IDENTITY;
TRUNCATE TABLE contas RESTART IDENTITY;
TRUNCATE TABLE transacoes RESTART IDENTITY;

-- DROP (apagar tabela inteira)
DROP TABLE usuarios;
DROP TABLE contas;
DROP TABLE transacoes;

-- JOINS
SELECT c.id, c.saldo, u.nome, u.email
FROM contas c
JOIN usuarios u ON c.usuario_id = u.id;

SELECT 
    t.id,
    t.valor,
    uo.nome AS origem,
    ud.nome AS destino
FROM transacoes t
JOIN contas co ON t.conta_origem = co.id
JOIN usuarios uo ON co.usuario_id = uo.id
JOIN contas cd ON t.conta_destino = cd.id
JOIN usuarios ud ON cd.usuario_id = ud.id;

-- Transações de um usuário específico
SELECT t.*
FROM transacoes t
JOIN contas c ON t.conta_origem = c.id
WHERE c.usuario_id = 1;

------------------------------------
Nodemon + Banco de Dados (PostgreSQL)

# Instalar dependências do backend
npm install express pg cors

# Instalar nodemon global
npm install -g nodemon

# Ou instalar nodemon local no projeto
npm install --save-dev nodemon

------------------------------------
Arquivo .env (conexão com o PostgreSQL)

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=SUA_SENHA_AQUI
DB_DATABASE=seu_banco

------------------------------------
