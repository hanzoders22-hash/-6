# Практична робота: CI/CD GitHub Actions → AWS EC2

Готовий навчальний Node.js-проєкт з автоматичними тестами, збіркою і доставкою на Ubuntu EC2 через SSH/rsync та PM2.

## 1. Локальний запуск

Потрібен Node.js 22 і npm. Виконайте:

```bash
npm ci
npm test
npm run build
npm start
```

Відкрийте http://localhost:3000 та http://localhost:3000/health. Зупинка: Ctrl+C.

## 2. AWS EC2 (потребує власного AWS-акаунта)

**Увага:** EC2 може коштувати грошей. Перевірте актуальну доступність Free Tier та тарифи у своєму акаунті. Ubuntu 20.04 застаріла: для нових інстансів краще використовувати підтримувану Ubuntu 24.04 LTS. AMI ID залежить від регіону та часу, не копіюйте старий ID без перевірки.

Встановіть AWS CLI, виконайте `aws configure` (ключі ніколи не додавайте до репозиторію) та оберіть `us-east-1`.

```bash
aws ec2 describe-images --owners 099720109477 \
  --filters 'Name=name,Values=ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*' 'Name=state,Values=available' \
  --query 'reverse(sort_by(Images,&CreationDate))[:5].[ImageId,Name]' --output table --region us-east-1
```

Оберіть доступний AMI ID для архітектури x86_64. Якщо потрібна саме Ubuntu 20.04 за вимогою викладача, змініть фільтр на `ubuntu/images/hvm-ssd/ubuntu-focal-20.04-amd64-server-*`, але перевірте підтримку/доступність.

Створіть ключ у Linux/macOS/WSL (або через AWS Console):

```bash
aws ec2 create-key-pair --key-name devops-key --key-type rsa --key-format pem --query KeyMaterial --output text --region us-east-1 > devops-key.pem
chmod 600 devops-key.pem
```

Створіть Security Group в EC2 Console → Security Groups → Create security group у **тій самій VPC**, що й інстанс. Додайте TCP 22 лише для вашої IP-адреси (/32), TCP 3000 лише для вашої IP-адреси (/32) для демонстрації. **Для GitHub-hosted runners SSH-доступ із мінливої IP-адреси потрібно окремо вирішити**: тимчасове правило SSH для лабораторії, self-hosted runner у VPC або безпечніший деплой через AWS SSM. Не залишайте порт 22 відкритим для всього інтернету на постійній основі.

Запуск (замініть значення; SG ID і subnet ID візьміть у консолі):

```bash
aws ec2 run-instances --image-id ami-REPLACE_ME --instance-type t3.micro \
  --key-name devops-key --security-group-ids sg-REPLACE_ME \
  --subnet-id subnet-REPLACE_ME --associate-public-ip-address \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=devops-lab}]' \
  --region us-east-1
```

Тип `t3.micro` — приклад, не гарантія безкоштовності. Якщо AWS-акаунт/регіон дозволяє інший відповідний тип, оберіть його.

```bash
aws ec2 describe-instances --region us-east-1 \
  --filters 'Name=tag:Name,Values=devops-lab' \
  --query 'Reservations[].Instances[].[InstanceId,State.Name,PublicIpAddress]' --output table
ssh -i devops-key.pem ubuntu@YOUR_PUBLIC_IP
```

У разі помилки SSH перевірте SG, public IP, маршрутизацію, правильний ключ і ім'я `ubuntu`.

## 3. Одноразове налаштування сервера

Підключіться через SSH і виконайте на EC2:

```bash
sudo apt-get update
sudo apt-get install -y curl ca-certificates rsync
# Встановлення Node.js 22 із NodeSource (перевіряйте зовнішні скрипти перед виконанням):
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
sudo -E bash /tmp/nodesource_setup.sh
sudo apt-get install -y nodejs
sudo npm install -g pm2
mkdir -p ~/nodeapp
node --version
npm --version
pm2 --version
```

Для автозапуску PM2 після перезавантаження: `pm2 startup` і виконайте команду, яку він виведе. Після першого деплою `pm2 save` виконується пайплайном.

## 4. GitHub Secrets

GitHub → репозиторій → Settings → Secrets and variables → Actions → New repository secret:

- `EC2_HOST`: публічна IP-адреса EC2.
- `EC2_USER`: `ubuntu`.
- `EC2_SSH_KEY_B64`: base64-вміст приватного `.pem` ключа **одним рядком**.
- `EC2_HOST_KEY`: **додатковий секрет для безпечної перевірки SSH host key**. Підключіться до EC2 вручну та перевірте fingerprint через консоль EC2/на сервері; додайте перевірений рядок `YOUR_PUBLIC_IP ssh-ed25519 AAAA...` у secret. Отримати кандидатний рядок можна через `ssh-keyscan -t ed25519 YOUR_PUBLIC_IP`, але **не довіряйте йому без незалежної перевірки fingerprint**. Якщо IP зміниться, оновіть і `EC2_HOST`, і `EC2_HOST_KEY`.

У Linux/macOS/WSL:

```bash
base64 -w 0 devops-key.pem
```

У PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path './devops-key.pem')))
```

Base64 **не є шифруванням**; це лише кодування. Ніколи не комітьте `.pem`, секрети або AWS credentials.

## 5. GitHub Actions

Створіть власний репозиторій, запуште код у гілку `main`:

```bash
git init
git add .
git commit -m "Add Node.js CI/CD pipeline"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Відкрийте вкладку Actions. `ci` виконує `npm ci`, `npm test`, `npm run build`; `deploy` запускається лише після успішного CI на `main` (не для pull request). Він завантажує білд, передає файли через rsync, встановлює production-залежності та перезапускає PM2. `EC2_HOST_KEY` потрібен для host verification без небезпечного `StrictHostKeyChecking=no`.

Перевірте `http://YOUR_PUBLIC_IP:3000` і `http://YOUR_PUBLIC_IP:3000/health` (порт 3000 має бути дозволений у SG для вашої IP). Для реального публічного застосунку використовуйте HTTPS через reverse proxy, наприклад Nginx, а не відкритий порт 3000.

## 6. Скриншоти для здачі

1. AWS EC2 → Instances: інстанс зі статусом **Running** та IP (приховайте зайві ідентифікатори за потреби).
2. GitHub → Settings → Secrets and variables → Actions: **назви** чотирьох секретів, не їхні значення.
3. GitHub → Actions: зелений успішний workflow, видно `ci` та `deploy`.
4. GitHub → Actions → deploy: успішні кроки `Copy build to EC2` та `Install and restart application on EC2`.
5. Браузер: сторінка застосунку за EC2 IP та `/health`.
6. Термінал EC2: `pm2 list` з online-статусом.

Для здачі надішліть посилання на власний GitHub-репозиторій. Архів сам по собі не створює AWS-ресурси й не виконує деплой без ваших AWS/GitHub налаштувань.

## 7. Завершення роботи / витрати

Зупиніть або видаліть EC2 після перевірки, якщо він більше не потрібен. Зупинений інстанс може й надалі спричиняти витрати за EBS та публічну IPv4. Видаліть непотрібні ресурси в AWS Console. Не видаляйте ключі до завершення роботи.
