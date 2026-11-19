export interface WsJwtPayload {
  sub: number;
  role: string;
  gmail: string;
  jti: string;
  iat?: number;
  exp?: number;
}
