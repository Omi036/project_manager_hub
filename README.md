# Project Manager Hub
Project Manager Hub is a small resource that allows project management.  

LLM (Claude Free Plan) was used to generate the minimal functionality and interface;   
Human labor was used for structuring, polishing the interface and refactoring the enormous amount of technical debt.


## Installation
1. Clone this repo: `git clone https://github.com/Omi036/project_manager_hub`
2. Copy `.env.example` to `.env` and fill with your data.
3. Import the `server/config/setup.sql` file to your MySQL database.
4. Install the dependencies in the server directory `npm i`
5. Finally, run the entry point in the server directory (server/main.js): `node main.js`
6. Open the website in your brower via the specified host and port in the `.env` file.

## Development login
When `NODE_ENV` is not set to `production`, the user menu includes a one-click development login. It creates or reuses the reserved `dev_dummy` account (`Development User`, member role) and starts a regular server session; no Discord account is required. Set `NODE_ENV=production` to disable the endpoint and hide the menu option. The reserved username must not already belong to an admin or a Discord-linked user. For plain HTTP development environments, set `COOKIE_SECURE=false`; HTTPS deployments should keep it enabled.


## TODO:
- ~~Add forms~~ [Done]
- Add contracts
- Add news comments
- Add profiles [Ongoing]
- Add organizations
- Add project, news and messages reactions
- ~~Relate threads and forms to a project~~ [Done]
- Allow hidden elements
- Optimize data from client device
- Add more options for discussions
- Migrate to react and sass for gods sake