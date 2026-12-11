FROM python:3.11-slim

# Set working directory
WORKDIR /app

# Install dependencies first (layer caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application files
COPY . .

# Expose the Flask port
EXPOSE 5050

# Use a non-root user for security
RUN adduser --disabled-password --gecos '' appuser
USER appuser

CMD ["python", "app.py"]
