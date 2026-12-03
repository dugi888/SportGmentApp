# General Plan

- Implement web and mobile application. Use same codebase for both platforms.
- Follow the modern web and mobile application architecture.
- Git 'main' branch is default and protected and will simulate production environment, on 'dev' branch development environment. All changes must be done in a separate branch and merged to main via pull request, which will be created by the developers.
- Use GitHub Actions to automatically deploy the application to hosting platforms on every push to the main branch.
- Use docker for local development and testing. Use docker-compose to run the application in a containerized environment.

## Technology Stack

- Use tamagui for UI components

## Development stages

1. Implement web app following the general plan for web application [docu/web.md](web.md).
2. Create CI/CD pipeline for web application.
3. Implement mobile app following the general plan for mobile application [docu/mobile.md](mobile.md), after the web app is implemented.
4. Create CI/CD pipeline for mobile application.
