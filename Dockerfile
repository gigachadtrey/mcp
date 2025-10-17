FROM node:22-slim

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the MCP server
RUN npx @smithery/cli build -o .smithery/index.cjs

# Expose port 8080 for HTTP transport
EXPOSE 8080

# Set environment variable for port
ENV PORT=8080

# Start the MCP server
CMD ["node", ".smithery/index.cjs"]
