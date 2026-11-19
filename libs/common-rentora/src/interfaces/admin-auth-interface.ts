export interface AdminJwtPayload {
  sub: number;
  gmail: string;
  role: string;
  type: 'ADMIN';
  jti?: string;
  sv?: string;
  iat?: number;
  exp?: number;
}

export interface AdminAuthUser {
  id: number;
  gmail: string;
  role: string;
  type: 'ADMIN';
}
