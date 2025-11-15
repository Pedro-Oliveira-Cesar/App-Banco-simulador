import express from "express";
import cors from "cors";
import pool from "./db.js";

const app = express();
app.use(cors());
app.use(express.json());

// ======================================================
// 🔥 TESTE DE CONEXÃO
// ======================================================
pool.query("SELECT current_database()", (err, result) => {
  if (err) {
    console.log("❌ ERRO ao conectar no banco:", err);
  } else {
    console.log("📌 Conectado ao banco:", result.rows[0].current_database);
  }
});

// ======================================================
// ✔ ROTA TESTE
// ======================================================
app.get("/", (req, res) => {
  res.json({ message: "API funcionando 🚀" });
});

// ======================================================
// ✔ CADASTRO — cria usuário + conta
// ======================================================
app.post("/cadastro", async (req, res) => {
  const { nome, cpf, cep, senha } = req.body;

  try {
    const result = await pool.query(
      "INSERT INTO usuarios (nome, cpf, cep, senha) VALUES ($1, $2, $3, $4) RETURNING id, nome, cpf",
      [nome, cpf, cep, senha]
    );

    const usuarioId = result.rows[0].id;

    await pool.query(
      "INSERT INTO contas (usuario_id, saldo) VALUES ($1, 0)",
      [usuarioId]
    );

    res.json({
      status: "ok",
      message: "Usuário + conta criados",
      user: result.rows[0],
    });
  } catch (erro) {
    console.error("❌ Erro no cadastro:", erro);
    res.status(500).json({ status: "erro", message: "Erro ao cadastrar" });
  }
});

// ======================================================
// ✔ LOGIN
// ======================================================
app.post("/login", async (req, res) => {
  const { cpf, senha } = req.body;

  try {
    const result = await pool.query(
      "SELECT * FROM usuarios WHERE cpf = $1 AND senha = $2",
      [cpf, senha]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        status: "erro",
        message: "CPF ou senha incorretos!",
      });
    }

    res.json({
      status: "ok",
      message: "Login realizado!",
      user: result.rows[0],
    });
  } catch (erro) {
    console.log("❌ Erro no login:", erro);
    res.status(500).json({ status: "erro", message: "Erro no servidor" });
  }
});

// ======================================================
// ✔ BUSCAR USUÁRIO PELO CPF (para PIX)
// ======================================================
app.post("/buscar-usuario-cpf", async (req, res) => {
  try {
    const { cpf } = req.body;

    if (!cpf) {
      return res.json({ status: "erro", message: "CPF não recebido" });
    }

    const result = await pool.query(
      "SELECT id, nome, cpf FROM usuarios WHERE cpf = $1",
      [cpf]
    );

    if (result.rows.length === 0) {
      return res.json({
        status: "erro",
        message: "Usuário não encontrado",
      });
    }

    res.json({
      status: "ok",
      user: result.rows[0],
    });
  } catch (erro) {
    console.log("❌ ERRO NO /buscar-usuario-cpf:", erro);
    res
      .status(500)
      .json({ status: "erro", message: "Erro ao buscar usuário" });
  }
});

// ======================================================
// ✔ SALDO — cria conta automaticamente se não existir
// ======================================================
app.get("/saldo/:id", async (req, res) => {
  try {
    const userId = req.params.id;

    const result = await pool.query(
      "SELECT saldo FROM contas WHERE usuario_id = $1",
      [userId]
    );

    if (result.rows.length === 0) {
      await pool.query(
        "INSERT INTO contas (usuario_id, saldo) VALUES ($1, 0)",
        [userId]
      );

      return res.json({ saldo: 0 });
    }

    res.json(result.rows[0]);
  } catch (erro) {
    console.error("❌ Erro ao buscar saldo:", erro);
    res.status(500).json({ erro: "Erro ao buscar saldo" });
  }
});

// ======================================================
// ✔ ROTA DE TRANSACOES (Extrato)
// ======================================================
app.get("/transacoes/:id", async (req, res) => {
  const userId = req.params.id;

  try {
    const result = await pool.query(
      `
      SELECT 
        t.id,
        t.valor,
        t.tipo,
        t.data,
        c1.usuario_id AS origem_user,
        c2.usuario_id AS destino_user,
        u1.nome AS nome_origem,
        u2.nome AS nome_destino
      FROM transacoes t
      JOIN contas c1 ON t.origem_id = c1.id
      JOIN contas c2 ON t.destino_id = c2.id
      JOIN usuarios u1 ON u1.id = c1.usuario_id
      JOIN usuarios u2 ON u2.id = c2.usuario_id
      WHERE c1.usuario_id = $1 OR c2.usuario_id = $1
      ORDER BY t.data DESC;
      `,
      [userId]
    );

    res.json(result.rows);
  } catch (erro) {
    console.error("❌ Erro ao buscar transações:", erro);
    res.status(500).json({ erro: "Erro ao buscar transações" });
  }
});

// ======================================================
// ✔ PIX
// ======================================================
app.post("/pix", async (req, res) => {
  const { origem_id, destino_id, valor } = req.body;

  try {
    await pool.query("BEGIN");

    await pool.query(
      "UPDATE contas SET saldo = saldo - $1 WHERE usuario_id = $2",
      [valor, origem_id]
    );

    await pool.query(
      "UPDATE contas SET saldo = saldo + $1 WHERE usuario_id = $2",
      [valor, destino_id]
    );

    await pool.query(
      `
      INSERT INTO transacoes (origem_id, destino_id, valor, tipo)
      VALUES(
        (SELECT id FROM contas WHERE usuario_id = $1),
        (SELECT id FROM contas WHERE usuario_id = $2),
        $3,
        'pix'
      );
      `,
      [origem_id, destino_id, valor]
    );

    await pool.query("COMMIT");

    res.json({ status: "ok", message: "PIX enviado!" });
  } catch (erro) {
    await pool.query("ROLLBACK");
    console.log("❌ Erro no PIX:", erro);
    res.status(500).json({ status: "erro", message: "Erro ao enviar PIX" });
  }
});

// ======================================================
// ✔ ESTORNO
// ======================================================
app.post("/estorno", async (req, res) => {
  const { transacao_id } = req.body;

  if (!transacao_id) {
    return res.json({
      status: "erro",
      message: "ID da transação não enviado.",
    });
  }

  try {
    // Buscar transação original
    const t = await pool.query(
      `
      SELECT 
        t.id,
        t.valor,
        c1.usuario_id AS origem_user,
        c2.usuario_id AS destino_user
      FROM transacoes t
      JOIN contas c1 ON t.origem_id = c1.id
      JOIN contas c2 ON t.destino_id = c2.id
      WHERE t.id = $1
      `,
      [transacao_id]
    );

    if (t.rows.length === 0) {
      return res.json({
        status: "erro",
        message: "Transação não encontrada.",
      });
    }

    const trans = t.rows[0];

    await pool.query("BEGIN");

    // Devolve para o usuário de origem
    await pool.query(
      "UPDATE contas SET saldo = saldo + $1 WHERE usuario_id = $2",
      [trans.valor, trans.origem_user]
    );

    // Remove do usuário que recebeu
    await pool.query(
      "UPDATE contas SET saldo = saldo - $1 WHERE usuario_id = $2",
      [trans.valor, trans.destino_user]
    );

    // Registrar como transação de estorno
    await pool.query(
      `
      INSERT INTO transacoes (origem_id, destino_id, valor, tipo)
      VALUES (
        (SELECT id FROM contas WHERE usuario_id = $1),
        (SELECT id FROM contas WHERE usuario_id = $2),
        $3,
        'estorno'
      )
      `,
      [trans.destino_user, trans.origem_user, trans.valor]
    );

    await pool.query("COMMIT");

    res.json({ status: "ok", message: "Estorno realizado com sucesso!" });
  } catch (erro) {
    await pool.query("ROLLBACK");
    console.log("❌ Erro no estorno:", erro);
    res.json({
      status: "erro",
      message: "Erro ao realizar estorno.",
    });
  }
});

// ======================================================
// ✔ INICIAR SERVIDOR
// ======================================================
app.listen(3000, () => {
  console.log("🚀 Servidor rodando em http://localhost:3000");
});















