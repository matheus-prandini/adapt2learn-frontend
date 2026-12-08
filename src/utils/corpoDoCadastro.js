// Corpo de POST /signup e POST /signup-google: só os dados do perfil.
// A credencial fica com o Firebase Auth; o backend não a recebe (adapt2learn#202).
// Lista fechada de campos: o que não está aqui não sai, mesmo que venha junto.

/**
 * @param {{ role: string, birthDate: string, school: string, grade?: string }} dados
 */
export function perfilDoCadastro({ role, birthDate, school, grade }) {
  return {
    birth_date: birthDate,
    role,
    school_id: school,
    // grade_level só vai para aluno.
    ...(role === 'student' ? { grade_level: grade } : {}),
  }
}

/**
 * Corpo do cadastro por e-mail: nome, e-mail e o perfil.
 * @param {{ name: string, email: string, role: string, birthDate: string, school: string, grade?: string }} dados
 */
export function corpoDoCadastroPorEmail({ name, email, ...perfil }) {
  return { name, mail: email, ...perfilDoCadastro(perfil) }
}
