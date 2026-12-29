import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://ximplez.cloudflareaccess.com";
const publicKeys = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
export const adminHost = "ilink-admin.ximplez.com";

export async function isOwner(request, env, keys = publicKeys) {
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!jwt || !env.ADMIN_EMAIL || !env.ACCESS_AUD) return false;
  try {
    const { payload } = await jwtVerify(jwt, keys, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "email", "sub"],
    });
    return payload.email === env.ADMIN_EMAIL;
  } catch {
    return false;
  }
}
