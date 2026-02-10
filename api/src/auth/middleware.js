
import jwt from 'jsonwebtoken';

export function issueAccessToken(user){
  return jwt.sign({ uid: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '15m' });
}
export function issueRefreshToken(){
  return jwt.sign({ t: Date.now() }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

export function requireAuth(req, res, next){
  const token = req.cookies['access_token'];
  if(!token) return res.status(401).json({ error: 'unauthorized' });
  try{
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.uid, role: payload.role };
    next();
  }catch(e){
    return res.status(401).json({ error: 'token_invalid' });
  }
}
