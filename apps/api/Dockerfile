FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm install
# download the embedding model at build time so the first upload does not wait on it
RUN node -e "import('@huggingface/transformers').then(m=>m.pipeline('feature-extraction','Xenova/bge-small-en-v1.5',{dtype:'fp32'})).then(()=>console.log('model cached'))"
COPY tsconfig.json ./
COPY src ./src
RUN npm run build
COPY src/db/migrations ./dist/db/migrations
EXPOSE 4000
CMD ["node", "dist/index.js"]
