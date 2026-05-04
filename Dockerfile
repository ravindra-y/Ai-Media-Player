# Use the official lightweight Nginx image
FROM nginx:alpine

# Copy the custom Nginx configuration to the container
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy the static website files to the Nginx html directory
COPY . /usr/share/nginx/html

# Expose port 8080
EXPOSE 8080
