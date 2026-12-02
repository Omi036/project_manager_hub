# Project Manager Hub
Project Manager Hub is a small resource that allows project management.  

LLM (Claude Free Plan) was used to generate the minimal functionality and interface;   
Human labor was used for structuring, polishing the interface and refactoring the enormous amount of technical debt.


## Installation
1. Clone this repo: `git clone https://github.com/Omi036/project_manager_hub`
2. Copy `.env.example` to `.env` and fill with your data.
3. Import the `server/setup.sql` file to your MySQL database.
4. Install the dependencies in the server directory `npm i`
5. Finally, run the entry point in the server directory (server/main.js): `node main.js`
6. Open the website in your brower via the specified host and port in the `.env` file.


## TODO:
- Add forms
- Add contracts
- Add news comments
- Add profiles
- Add organizations
- Add project, news and messages reactions
- ~~Relate threads and forms to a project~~ [Done]
- Allow hidden elements
- Optimize data from client device
- Add more options for discussions