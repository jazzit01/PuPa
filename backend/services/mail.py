import smtplib
import ssl
from email.message import EmailMessage
import config


def send_recovery_email(address: str, token: str):
    if not config.SMTP_HOST or not config.MAIL_FROM:
        raise RuntimeError('Recovery email transport is not configured')
    message = EmailMessage()
    message['From'] = config.MAIL_FROM
    message['To'] = address
    message['Subject'] = 'WSON password recovery'
    message.set_content(
        'Someone requested a password reset for your WSON account.\n\n'
        f'Enter this recovery code in the app:\n{token}\n\n'
        'It expires in 15 minutes and can only be used once. '
        'Ignore this message if you did not request a reset. Never share this code.'
    )
    send_message(message)


def send_message(message):
    with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=10) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        if config.SMTP_USERNAME:
            smtp.login(config.SMTP_USERNAME, config.SMTP_PASSWORD)
        smtp.send_message(message)

def send_student_code(address: str, code: str):
    message = EmailMessage()
    message['From'] = config.MAIL_FROM
    message['To'] = address
    message['Subject'] = 'WSON student verification'
    message.set_content(f'Your WSON verification code is {code}. It expires in 10 minutes.')
    send_message(message)
