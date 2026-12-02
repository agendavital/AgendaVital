require('dotenv').config({
  path: require('node:path').resolve(__dirname, '../.env'),
});
const sql = require('mssql');

const documentTypes = [
  ['IDENTIFICACION', 'Documento de identidad', true, false],
  ['EXAMEN_PREVIO', 'Examen ocupacional previo', false, true],
  ['SOPORTE_ADICIONAL', 'Soporte adicional', false, false],
];

const documentStates = [
  ['PENDIENTE_REVISION', 'Pendiente de revisión'],
  ['APROBADO', 'Aprobado'],
  ['RECHAZADO', 'Rechazado'],
];

async function seedDocumentCatalog() {
  const pool = await sql.connect({
    server: process.env.DB_SERVER,
    port: Number(process.env.DB_PORT ?? 1433),
    database: process.env.DB_DATABASE,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: { encrypt: true, trustServerCertificate: true },
  });
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    for (const [code, name, required, requiresExpiration] of documentTypes) {
      await new sql.Request(transaction)
        .input('code', sql.VarChar(40), code)
        .input('name', sql.NVarChar(100), name)
        .input('required', sql.Bit, required)
        .input('requiresExpiration', sql.Bit, requiresExpiration).query(`
          IF NOT EXISTS (SELECT 1 FROM dbo.TipoDocumento WHERE Codigo = @code)
          BEGIN
            INSERT INTO dbo.TipoDocumento
              (Codigo, Nombre, EsObligatorio, RequiereVencimiento, Activo)
            VALUES
              (@code, @name, @required, @requiresExpiration, 1);
          END
        `);
    }

    for (const [code, name] of documentStates) {
      await new sql.Request(transaction)
        .input('code', sql.VarChar(40), code)
        .input('name', sql.NVarChar(80), name).query(`
          IF NOT EXISTS (SELECT 1 FROM dbo.EstadoDocumento WHERE Codigo = @code)
          BEGIN
            INSERT INTO dbo.EstadoDocumento (Codigo, Nombre)
            VALUES (@code, @name);
          END
        `);
    }

    await transaction.commit();
    console.log('Catálogos de documentos preparados.');
  } catch (error) {
    await transaction.rollback();
    throw error;
  } finally {
    await pool.close();
  }
}

seedDocumentCatalog().catch((error) => {
  console.error(
    'No fue posible preparar los catálogos de documentos:',
    error.message,
  );
  process.exit(1);
});
