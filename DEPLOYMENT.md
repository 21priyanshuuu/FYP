# Medical Document Completeness System - Deployment Guide

## 🚀 Quick Deployment Options

### Option 1: Vercel (Recommended)
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy to Vercel
vercel

# Set environment variables in Vercel dashboard:
# GEMINI_API_KEY=your_gemini_api_key_here
```

### Option 2: Netlify
```bash
# Install Netlify CLI
npm i -g netlify-cli

# Build and deploy
npm run build
netlify deploy --prod --dir=.next

# Set environment variables in Netlify dashboard:
# GEMINI_API_KEY=your_gemini_api_key_here
```

### Option 3: Railway
```bash
# Install Railway CLI
npm i -g @railway/cli

# Deploy to Railway
railway login
railway init
railway up

# Set environment variables:
railway variables set GEMINI_API_KEY=your_gemini_api_key_here
```

### Option 4: Docker Deployment
```dockerfile
# Dockerfile
FROM node:18-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]
```

## ⚠️ Gemini API Quota Issue

### Current Problem
The application is hitting Gemini API quota limits:
- Error: `429 Too Many Requests`
- Model: `gemini-2.0-flash` (free tier limits)
- Limits: 0 requests remaining for current period

### Solutions

#### 1. Get Gemini API Key with Higher Quota
1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Create a new API key
3. Enable billing for higher quotas
4. Update environment variable: `GEMINI_API_KEY=your_new_key`

#### 2. Use Alternative Model (Lower Quota Usage)
Update the model in `src/app/api/ai-pdf-analyze/route.ts`:
```typescript
const model = genAI.getGenerativeModel({
  model: "gemini-1.5-flash", // Lower resource usage
});
```

#### 3. Implement Rate Limiting
Add rate limiting to prevent quota exhaustion:
```typescript
// Add to route.ts
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 requests per minute
  standardHeaders: true,
});
```

#### 4. Add Fallback Mode
Implement a fallback when quota is exceeded:
```typescript
// Add to route.ts
if (error.message.includes('quota')) {
  return NextResponse.json({
    error: 'API quota exceeded. Please try again later.',
    retryAfter: '35 seconds'
  }, { status: 429 });
}
```

## 🔧 Environment Variables Required

Create `.env.local` for development:
```env
GEMINI_API_KEY=your_gemini_api_key_here
NEXT_PUBLIC_APP_URL=http://localhost:3001
```

For production, set these in your hosting platform:
- `GEMINI_API_KEY` - Your Gemini API key
- `NEXT_PUBLIC_APP_URL` - Your deployed app URL

## 📋 Features Ready for Production

### ✅ Working Features
- **Document Check**: Rule-based PDF analysis (`/document-check`)
- **AI PDF Analyzer**: Gemini-powered analysis (`/ai-pdf-analyzer`)
- **Dashboard**: Analysis history and statistics (`/document-dashboard`)
- **Navigation**: Unified taskbar across all pages

### 🔧 Technical Stack
- **Frontend**: Next.js 16.1.1 with React 19
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **AI**: Google Gemini API
- **TypeScript**: Full type safety
- **Build**: Optimized production build ready

## 🌐 Access URLs After Deployment

Replace `your-domain.com` with your actual domain:

- **Home**: `https://your-domain.com/`
- **Document Check**: `https://your-domain.com/document-check`
- **AI Analyzer**: `https://your-domain.com/ai-pdf-analyzer`
- **Dashboard**: `https://your-domain.com/document-dashboard`
- **API Routes**: `https://your-domain.com/api/*`

## 🛠️ Local Development Setup

```bash
# Clone repository
git clone <your-repo-url>
cd fyp/my-app

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Edit .env.local with your API key

# Start development server
npm run dev
```

## 📊 Monitoring & Analytics

### Recommended Additions
1. **Error Tracking**: Sentry or LogRocket
2. **API Monitoring**: Track Gemini API usage
3. **User Analytics**: Google Analytics or Plausible
4. **Performance**: Vercel Analytics or CloudWatch

## 🔒 Security Considerations

1. **API Key Protection**: Never expose in frontend code
2. **File Upload Limits**: 15MB limit enforced
3. **Input Validation**: File type and size validation
4. **Rate Limiting**: Prevent abuse and quota exhaustion
5. **HTTPS Only**: Ensure SSL in production

## 🚨 Troubleshooting

### Common Issues
1. **API Quota Exceeded**: Wait for quota reset or upgrade plan
2. **Build Errors**: Check Node.js version (18+ recommended)
3. **Environment Variables**: Ensure all required vars are set
4. **File Upload Issues**: Check file size and format validation

### Debug Mode
Enable debug logging:
```typescript
// Add to route.ts
console.log('🔍 Debug mode enabled');
```

## 📞 Support

For deployment issues:
1. Check deployment platform logs
2. Verify environment variables
3. Test API endpoints individually
4. Monitor Gemini API usage dashboard

---

**Ready for production deployment! 🚀**
